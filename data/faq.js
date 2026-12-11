/* ============================================================
   TC TACOS — FAQ DATA   data/faq.js
   ------------------------------------------------------------
   Single source of truth for every question and answer on the
   site: the homepage FAQ, the /faq page and the event landing
   pages all render from here (landing-render.js). Shaped like
   future database records.

   Answers use verified business facts only (see CLAUDE.md).
   Do not add policies, timings, staffing, payment methods or
   guest limits that TC Tacos has not confirmed.
   ============================================================ */

/**
 * @typedef {{ en: string, es: string }} LocalizedText   May contain simple inline HTML (links).
 *
 * @typedef {Object} FaqCategory
 * @property {string} id
 * @property {LocalizedText} title
 *
 * @typedef {Object} FaqItem
 * @property {string} id            Stable id (future primary key)
 * @property {string} category      FaqCategory id
 * @property {LocalizedText} q
 * @property {LocalizedText} a
 * @property {number=} home         Position in the homepage FAQ (omit = not on the homepage)
 * @property {string=} event        Event id when the question is specific to one occasion
 * @property {boolean=} chatLink    Append a "Chat with us" link after the answer
 */

window.TC_FAQ = {
  version: '2026-12-10',

  /** @type {FaqCategory[]} */
  categories: [
    { id: 'booking', title: { en: 'Booking & your deposit', es: 'Reservas y depósito' } },
    { id: 'pricing', title: { en: 'Pricing & packages', es: 'Precios y paquetes' } },
    { id: 'food',    title: { en: 'Food & menu', es: 'Comida y menú' } },
    { id: 'service', title: { en: 'Service area & setup', es: 'Zona de servicio' } },
    { id: 'events',  title: { en: 'Planning by occasion', es: 'Según tu evento' } }
  ],

  /** @type {FaqItem[]} */
  items: [
    /* ── Booking ─────────────────────────────────────── */
    { id: 'reserve', category: 'booking', home: 1,
      q: { en: 'How do I reserve my date?', es: '¿Cómo reservo mi fecha?' },
      a: { en: 'Choose an open date on our booking calendar, answer a few quick questions about your event (guest count, location, package and menu) and pay the $200 deposit. Your date is reserved once the deposit is paid.',
           es: 'Escoge una fecha disponible en nuestro calendario de reservas, responde unas preguntas rápidas sobre tu evento (invitados, ubicación, paquete y menú) y paga el depósito de $200. Tu fecha queda reservada cuando se paga el depósito.' } },
    { id: 'deposit', category: 'booking', home: 3,
      q: { en: 'What does the $200 deposit do?', es: '¿Para qué es el depósito de $200?' },
      a: { en: 'It holds your date on our calendar so a truck is reserved for you. The remaining balance is confirmed after Tony reviews your event details.',
           es: 'Aparta tu fecha en nuestro calendario para que un tráiler quede reservado para ti. El saldo restante se confirma después de que Tony revisa los detalles de tu evento.' } },
    { id: 'final-total', category: 'booking',
      q: { en: 'When is my final total confirmed?', es: '¿Cuándo se confirma mi total final?' },
      a: { en: 'After you reserve. Tony reviews every booking, looks at your guest count, menu, location and event details, and confirms your final total.',
           es: 'Después de reservar. Tony revisa cada reserva, considera el número de invitados, el menú, la ubicación y los detalles del evento, y confirma tu total final.' } },
    { id: 'book-early', category: 'booking',
      q: { en: 'How far ahead should I book?', es: '¿Con cuánta anticipación debo reservar?' },
      a: { en: 'As soon as you know your date. Popular weekends fill up, and the $200 deposit is what holds your date on our calendar.',
           es: 'En cuanto sepas tu fecha. Los fines de semana populares se llenan, y el depósito de $200 es lo que aparta tu fecha en el calendario.' } },

    /* ── Pricing ─────────────────────────────────────── */
    { id: 'cost', category: 'pricing', home: 2,
      q: { en: 'How much does taco catering cost?', es: '¿Cuánto cuesta el catering de tacos?' },
      a: { en: 'Our packages start at $1,000 (Backyard Fiesta), $2,000 (Grand Fiesta) and $3,000 (Signature Celebration). Your final price depends on guest count, menu choices, location and event details, and Tony confirms it after reviewing your booking.',
           es: 'Nuestros paquetes empiezan en $1,000 (Fiesta en el Patio), $2,000 (Gran Fiesta) y $3,000 (Celebración Signature). El precio final depende del número de invitados, el menú, la ubicación y los detalles del evento, y Tony lo confirma después de revisar tu reserva.' } },
    { id: 'starting-price', category: 'pricing',
      q: { en: 'Is the starting price my final price?', es: '¿El precio inicial es mi precio final?' },
      a: { en: 'Not automatically. A starting price is where each package begins. Your final quote depends on your guest count, menu, location and event details, and Tony confirms it after reviewing your booking.',
           es: 'No necesariamente. El precio inicial es donde empieza cada paquete. Tu cotización final depende del número de invitados, el menú, la ubicación y los detalles del evento, y Tony la confirma después de revisar tu reserva.' } },
    { id: 'package-diff', category: 'pricing',
      q: { en: 'What is the difference between the packages?', es: '¿Cuál es la diferencia entre los paquetes?' },
      a: { en: 'They are starting points for different sizes of celebration. Guest count, food quantities and service time are set in your personalized quote. <a href="/packages#compare">Compare the packages side by side</a>.',
           es: 'Son puntos de partida para celebraciones de distintos tamaños. El número de invitados, las cantidades de comida y el tiempo de servicio se definen en tu cotización personalizada. <a href="/packages#compare">Compara los paquetes lado a lado</a>.' } },

    /* ── Food ────────────────────────────────────────── */
    { id: 'menu', category: 'food', home: 8,
      q: { en: 'What is on the menu?', es: '¿Qué hay en el menú?' },
      a: { en: 'Asada, al pastor and pollo tacos and quesadillas, quesabirria, taco boxes and sodas. Menu options may vary by event. <a href="/menu">See the full menu</a>.',
           es: 'Tacos y quesadillas de asada, pastor y pollo, quesabirria, cajas de tacos y refrescos. Las opciones pueden variar según el evento. <a href="/menu">Ver el menú completo</a>.' } },
    { id: 'onsite', category: 'food', home: 5,
      q: { en: 'Do you cook at the event?', es: '¿Cocinan en el evento?' },
      a: { en: 'Yes. We bring the truck and cook everything fresh on-site, so your guests get their tacos hot.',
           es: 'Sí. Llevamos el tráiler y cocinamos todo fresco en el lugar, para que tus invitados reciban sus tacos calientes.' } },
    { id: 'customize', category: 'food',
      q: { en: 'Can I choose which dishes we serve?', es: '¿Puedo elegir qué platillos servir?' },
      a: { en: 'Yes. Mix tacos, quesadillas, quesabirria, taco boxes and sodas to suit your crowd, and tell us your choices when you reserve. Menu options may vary by event.',
           es: 'Sí. Combina tacos, quesadillas, quesabirria, cajas de tacos y refrescos al gusto de tus invitados, y dinos tu elección al reservar. Las opciones pueden variar según el evento.' } },
    { id: 'dietary', category: 'food', home: 7,
      q: { en: 'Can you work with allergies or dietary needs?', es: '¿Pueden adaptarse a alergias o necesidades alimenticias?' },
      a: { en: 'Add any allergies or dietary needs when you reserve your date, and Tony will let you know what the menu can accommodate.',
           es: 'Agrega cualquier alergia o necesidad alimenticia al reservar tu fecha, y Tony te dirá qué puede adaptar el menú.' } },

    /* ── Service area ────────────────────────────────── */
    { id: 'areas', category: 'service', home: 4,
      q: { en: 'Which areas do you serve?', es: '¿Qué áreas atienden?' },
      a: { en: 'We cater across the <span class="nowrap">Tri-Cities</span>: Kennewick, Pasco and Richland. Planning something farther out? Add the address when you reserve, since location is part of your final total.',
           es: 'Atendemos todo <span class="nowrap">Tri-Cities</span>: Kennewick, Pasco y Richland. ¿Tu evento es más lejos? Agrega la dirección al reservar, ya que la ubicación es parte de tu total final.' } },
    { id: 'venues', category: 'service',
      q: { en: 'Where can you set up?', es: '¿Dónde pueden instalarse?' },
      a: { en: 'We cook from our food truck at backyards, venues and workplaces across Kennewick, Pasco and Richland. Add the address when you reserve. If your venue has rules for outside caterers or food trucks, it is worth checking with them early.',
           es: 'Cocinamos desde nuestro food truck en patios, salones y lugares de trabajo en Kennewick, Pasco y Richland. Agrega la dirección al reservar. Si tu salón tiene reglas para proveedores externos o food trucks, conviene consultarlo con tiempo.' } },
    { id: 'same-day', category: 'service', home: 6,
      q: { en: 'Can you handle more than one event on the same day?', es: '¿Pueden atender más de un evento el mismo día?' },
      a: { en: 'We run three trucks and can serve up to three events per day. Popular weekends still fill up, so it is best to reserve early.',
           es: 'Tenemos tres tráileres y podemos atender hasta tres eventos por día. Los fines de semana populares se llenan, así que es mejor reservar con tiempo.' } },
    { id: 'more', category: 'service', home: 9, chatLink: true,
      q: { en: 'Have a question that isn\'t answered here?', es: '¿Tienes una pregunta que no está aquí?' },
      a: { en: 'Our chat answers questions about the menu, prices, availability and booking right away, any time of day, and can connect you with Tony when needed.',
           es: 'Nuestro chat responde preguntas sobre el menú, precios, disponibilidad y reservas al instante, a cualquier hora, y puede ponerte en contacto con Tony cuando haga falta.' } },

    /* ── By occasion ─────────────────────────────────── */
    { id: 'wed-venue', category: 'events', event: 'weddings',
      q: { en: 'Can you cater at our wedding venue?', es: '¿Pueden servir en el salón de nuestra boda?' },
      a: { en: 'We cook from our food truck at venues, backyards and other spaces across Kennewick, Pasco and Richland. Add your venue address when you reserve, since location is part of your quote. If your venue has rules for outside caterers or food trucks, check with them early.',
           es: 'Cocinamos desde nuestro food truck en salones, patios y otros espacios de Kennewick, Pasco y Richland. Agrega la dirección del salón al reservar, ya que la ubicación es parte de tu cotización. Si el salón tiene reglas para proveedores externos o food trucks, consúltalo con tiempo.' } },
    { id: 'wed-early', category: 'events', event: 'weddings',
      q: { en: 'How early should we reserve our wedding date?', es: '¿Con cuánta anticipación debemos reservar la fecha de la boda?' },
      a: { en: 'As soon as your date is set. Popular weekends fill up, and the $200 deposit is what holds your date. Tony then reviews your details and confirms your final total.',
           es: 'En cuanto tengan la fecha. Los fines de semana populares se llenan, y el depósito de $200 es lo que aparta su fecha. Después Tony revisa los detalles y confirma el total final.' } },
    { id: 'bday-home', category: 'events', event: 'birthdays',
      q: { en: 'Can you cater a birthday party at our house?', es: '¿Pueden servir una fiesta de cumpleaños en nuestra casa?' },
      a: { en: 'Yes. We bring the truck to backyards across Kennewick, Pasco and Richland and cook right where the party is. Add your address when you reserve.',
           es: 'Sí. Llevamos el tráiler a patios de Kennewick, Pasco y Richland y cocinamos justo donde está la fiesta. Agrega tu dirección al reservar.' } },
    { id: 'grad-season', category: 'events', event: 'graduations',
      q: { en: 'Graduation season is busy. Can you still fit our party in?', es: 'La temporada de graduaciones es muy ocupada. ¿Todavía pueden atender nuestra fiesta?' },
      a: { en: 'We run three trucks and can serve up to three events per day, which helps on busy weekends. Dates still fill up, so reserve yours with the $200 deposit as early as you can.',
           es: 'Tenemos tres tráileres y podemos atender hasta tres eventos por día, lo que ayuda en los fines de semana ocupados. Aun así las fechas se llenan, así que reserva la tuya con el depósito de $200 lo antes posible.' } },
    { id: 'grad-home', category: 'events', event: 'graduations',
      q: { en: 'Can we host the graduation party at home?', es: '¿Podemos hacer la fiesta de graduación en casa?' },
      a: { en: 'Yes. We cook from our food truck at homes, venues and workplaces across Kennewick, Pasco and Richland. Add your address when you reserve, since location is part of your quote.',
           es: 'Sí. Cocinamos desde nuestro food truck en casas, salones y lugares de trabajo de Kennewick, Pasco y Richland. Agrega tu dirección al reservar, ya que la ubicación es parte de tu cotización.' } },
    { id: 'corp-workplace', category: 'events', event: 'corporate-events',
      q: { en: 'Can you cater at our workplace?', es: '¿Pueden servir en nuestro lugar de trabajo?' },
      a: { en: 'Yes. We cater at workplaces and venues across Kennewick, Pasco and Richland. Add the address when you reserve; location is part of your quote.',
           es: 'Sí. Atendemos lugares de trabajo y salones en Kennewick, Pasco y Richland. Agrega la dirección al reservar; la ubicación es parte de tu cotización.' } },
    { id: 'corp-types', category: 'events', event: 'corporate-events',
      q: { en: 'What kinds of company events do you cater?', es: '¿Qué tipo de eventos de empresa atienden?' },
      a: { en: 'Team lunches, customer appreciation days, holiday parties and other company gatherings. Tell us about your event when you reserve and Tony will confirm the details.',
           es: 'Comidas de equipo, días de agradecimiento a clientes, fiestas de fin de año y otras reuniones de empresa. Cuéntanos sobre tu evento al reservar y Tony confirmará los detalles.' } },
    { id: 'corp-boxes', category: 'events', event: 'corporate-events',
      q: { en: 'Do you offer taco boxes?', es: '¿Ofrecen cajas de tacos?' },
      a: { en: 'Yes, Taco Boxes are on our menu: boxed taco spreads that are easy to set out and share with a crowd. Menu options may vary by event.',
           es: 'Sí, las Cajas de Tacos están en nuestro menú: tacos en caja, fáciles de servir y compartir con un grupo grande. Las opciones pueden variar según el evento.' } },
    { id: 'priv-types', category: 'events', event: 'private-celebrations',
      q: { en: 'What kinds of private events do you cater?', es: '¿Qué tipo de eventos privados atienden?' },
      a: { en: 'Family dinners, reunions, weekend get-togethers and other private celebrations at homes and venues across the <span class="nowrap">Tri-Cities</span>. Tell us what you are planning when you reserve.',
           es: 'Cenas familiares, reuniones, fines de semana con amigos y otras celebraciones privadas en casas y salones de <span class="nowrap">Tri-Cities</span>. Cuéntanos qué planeas al reservar.' } },
    { id: 'priv-small', category: 'events', event: 'private-celebrations',
      q: { en: 'Which package fits a smaller gathering?', es: '¿Qué paquete conviene para una reunión más pequeña?' },
      a: { en: 'Backyard Fiesta is made for backyard parties, family dinners and casual get-togethers, starting at $1,000. Your final quote depends on guest count, menu, location and event details.',
           es: 'Fiesta en el Patio está pensada para fiestas en el patio, cenas familiares y reuniones casuales, desde $1,000. Tu cotización final depende del número de invitados, el menú, la ubicación y los detalles del evento.' } }
  ]
};
