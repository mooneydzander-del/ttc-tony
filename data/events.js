/* ============================================================
   TC TACOS — EVENT LANDING PAGES   data/events.js
   ------------------------------------------------------------
   One record per catering landing page (/catering/<slug>).
   scripts/build-pages.js turns each record into a page from the
   shared template pages/_event.main.html, and landing-render.js
   renders the same components in the browser (Spanish switch).
   Shaped like future database records.

   Copy rules: verified business facts only (CLAUDE.md). No
   testimonials, past-event claims, guest counts, service times,
   per-person prices or invented services. Package guidance only
   points to the "ideal for" wording in data/packages.js.
   ============================================================ */

/**
 * @typedef {{ en: string, es: string }} LocalizedText   May contain simple inline HTML.
 *
 * @typedef {Object} EventBenefit
 * @property {LocalizedText} title
 * @property {LocalizedText} body
 *
 * @typedef {Object} EventPage
 * @property {string} id              Stable id (future primary key)
 * @property {string} slug            URL segment: /catering/<slug>
 * @property {number} order
 * @property {LocalizedText} name     Short occasion name (links, nav)
 * @property {{ title: string, description: string, descriptionLive?: string, ogTitle: string }} meta   English page metadata.
 *   `description` never contains a price; `descriptionLive` may use {from}/{deposit}/{packages} and
 *   replaces it in the browser once current prices are confirmed from the database
 * @property {LocalizedText} eyebrow
 * @property {LocalizedText} title    H1
 * @property {LocalizedText} lede
 * @property {{ base: string, width: number, height: number, alt: LocalizedText }} image   Real event photography only
 * @property {LocalizedText} benefitsTitle
 * @property {EventBenefit[]} benefits
 * @property {LocalizedText} infoLede
 * @property {string} suggestedPackage   Package id from data/packages.js
 * @property {LocalizedText} packageGuide
 * @property {string[]} faqs             FaqItem ids from data/faq.js, in display order
 * @property {LocalizedText} ctaTitle
 */

window.TC_EVENTS = {
  version: '2026-12-10',
  basePath: '/catering/',

  /** Catering information that applies to every occasion. */
  info: [
    { id: 'menu',
      title: { en: 'The menu', es: 'El menú' },
      body:  { en: 'Asada, al pastor and pollo tacos and quesadillas, quesabirria, taco boxes and sodas. Options may vary by event. <a href="/menu">See the full menu</a>.',
               es: 'Tacos y quesadillas de asada, pastor y pollo, quesabirria, cajas de tacos y refrescos. Las opciones pueden variar según el evento. <a href="/menu">Ver el menú completo</a>.' } },
    { id: 'onsite',
      title: { en: 'Cooked on-site', es: 'Cocinado en el lugar' },
      body:  { en: 'We bring the food truck and cook everything fresh at your event, so every guest gets their food hot.',
               es: 'Llevamos el food truck y cocinamos todo fresco en tu evento, para que cada invitado reciba su comida caliente.' } },
    { id: 'area',
      title: { en: 'Where we cater', es: 'Dónde servimos' },
      body:  { en: '{places}. Farther out? Add the address when you reserve, since location is part of your quote.',
               es: '{places}. ¿Más lejos? Agrega la dirección al reservar, ya que la ubicación es parte de tu cotización.' } },
    { id: 'reserve',
      title: { en: 'Reserving your date', es: 'Cómo apartar tu fecha' },
      body:  { en: 'A {deposit} deposit holds your date. Tony reviews every booking and confirms your final total.',
               es: 'Un depósito de {deposit} aparta tu fecha. Tony revisa cada reserva y confirma tu total final.' } },
    { id: 'dietary',
      title: { en: 'Allergies & dietary needs', es: 'Alergias y dietas' },
      body:  { en: 'Add them when you reserve, and Tony will let you know what the menu can accommodate.',
               es: 'Agrégalas al reservar, y Tony te dirá qué puede adaptar el menú.' } }
  ],

  /** @type {EventPage[]} */
  events: [
    {
      id: 'weddings', slug: 'weddings', order: 1,
      name: { en: 'Weddings', es: 'Bodas' },
      meta: {
        title: 'Wedding Taco Catering in the Tri-Cities | TC Tacos Catering',
        description: 'Taco catering for weddings and receptions in Kennewick, Pasco and Richland, cooked fresh on-site from our food truck. Tony confirms your final quote.',
        descriptionLive: 'Taco catering for weddings and receptions in Kennewick, Pasco and Richland, cooked fresh on-site from our food truck. Packages start at {from}; Tony confirms your final quote.',
        ogTitle: 'Wedding Taco Catering | TC Tacos Catering'
      },
      eyebrow: { en: 'Wedding catering', es: 'Catering para bodas' },
      title: { en: 'Tacos for your reception, <em>cooked fresh on-site.</em>', es: 'Tacos para tu recepción, <em>cocinados al momento.</em>' },
      lede: { en: 'A relaxed, generous meal your guests will talk about long after the toasts. We bring the truck, cook at your venue and serve, so the two of you can enjoy the day.',
              es: 'Una comida abundante y relajada de la que tus invitados hablarán mucho después del brindis. Llevamos el tráiler, cocinamos en tu salón y servimos, para que ustedes disfruten el día.' },
      image: { base: 'g-lights', width: 1600, height: 900,
               alt: { en: 'Staff serving guests at the TC Tacos trailer under string lights after dark',
                      es: 'El equipo sirviendo a los invitados en el tráiler de TC Tacos bajo luces colgantes por la noche' } },
      benefitsTitle: { en: 'Why a taco truck works for a wedding', es: 'Por qué un taco truck funciona en una boda' },
      benefits: [
        { title: { en: 'Be guests at your own wedding', es: 'Sean invitados en su propia boda' },
          body:  { en: 'No trays to coordinate and no drop-off times to chase. We arrive, set up and take care of the food while you celebrate.',
                   es: 'Sin charolas que coordinar ni horarios de entrega que perseguir. Llegamos, nos instalamos y nos encargamos de la comida mientras celebran.' } },
        { title: { en: 'Hot off the griddle', es: 'Recién salido de la plancha' },
          body:  { en: 'Every taco is cooked at your reception, not delivered hours early and kept warm.',
                   es: 'Cada taco se cocina en tu recepción, no se entrega horas antes para mantenerlo caliente.' } },
        { title: { en: 'A meal that feels like the party', es: 'Una comida que se siente como la fiesta' },
          body:  { en: 'The sizzle, the smell and the line at the truck become part of the evening, not just dinner.',
                   es: 'El chisporroteo, el aroma y la fila en el tráiler se vuelven parte de la noche, no solo la cena.' } },
        { title: { en: 'Room on busy Saturdays', es: 'Espacio en sábados ocupados' },
          body:  { en: 'With three trucks serving up to three events a day, there is more room on popular weekends. Reserve early to hold yours.',
                   es: 'Con tres tráileres y hasta tres eventos por día, hay más espacio en los fines de semana populares. Reserva con tiempo para apartar el tuyo.' } }
      ],
      infoLede: { en: 'The essentials for planning wedding catering with us.', es: 'Lo esencial para planear el catering de tu boda con nosotros.' },
      suggestedPackage: 'signature-celebration',
      packageGuide: { en: 'Signature Celebration is the package built with weddings and receptions in mind. Planning something more intimate? Any package can be your starting point: your guest count, menu and venue set the final quote, and Tony confirms it.',
                      es: 'Celebración Signature es el paquete pensado para bodas y recepciones. ¿Planean algo más íntimo? Cualquier paquete puede ser su punto de partida: el número de invitados, el menú y el salón definen la cotización final, y Tony la confirma.' },
      faqs: ['wed-venue', 'wed-early', 'cost', 'dietary'],
      ctaTitle: { en: 'Let\'s put your wedding date on the calendar.', es: 'Pongamos la fecha de tu boda en el calendario.' }
    },
    {
      id: 'birthdays', slug: 'birthdays', order: 2,
      name: { en: 'Birthdays', es: 'Cumpleaños' },
      meta: {
        title: 'Birthday Party Taco Catering in the Tri-Cities | TC Tacos Catering',
        description: 'Birthday party taco catering at your home or venue in Kennewick, Pasco and Richland. Tacos cooked fresh on-site from our food truck.',
        descriptionLive: 'Birthday party taco catering at your home or venue in Kennewick, Pasco and Richland. Tacos cooked fresh on-site from our food truck. Packages start at {from}.',
        ogTitle: 'Birthday Party Taco Catering | TC Tacos Catering'
      },
      eyebrow: { en: 'Birthday catering', es: 'Catering para cumpleaños' },
      title: { en: 'Birthday tacos, <em>served right in your yard.</em>', es: 'Tacos de cumpleaños, <em>servidos en tu patio.</em>' },
      lede: { en: 'From a first birthday to a milestone fiftieth, we roll up, cook on-site and keep the tacos coming, so you can celebrate instead of cooking.',
              es: 'Desde un primer cumpleaños hasta unos cincuenta, llegamos, cocinamos en el lugar y seguimos sirviendo tacos, para que tú celebres en lugar de cocinar.' },
      image: { base: 'g-patio', width: 1600, height: 1440,
               alt: { en: 'Guests talking on the lawn and eating at patio tables under string lights',
                      es: 'Invitados conversando en el pasto y comiendo en mesas de patio bajo luces colgantes' } },
      benefitsTitle: { en: 'Why hosts book a taco truck for birthdays', es: 'Por qué un taco truck para un cumpleaños' },
      benefits: [
        { title: { en: 'Celebrate, don\'t cook', es: 'Celebra, no cocines' },
          body:  { en: 'We handle the food from setup to serving, so you can stay with your guests and the birthday person.',
                   es: 'Nos encargamos de la comida de principio a fin, para que te quedes con tus invitados y el festejado.' } },
        { title: { en: 'Crowd-pleasing favorites', es: 'Favoritos para todos' },
          body:  { en: 'Asada, al pastor and pollo tacos and quesadillas, plus quesabirria: food that is easy to love.',
                   es: 'Tacos y quesadillas de asada, pastor y pollo, además de quesabirria: comida que a todos les gusta.' } },
        { title: { en: 'We come to your home', es: 'Vamos a tu casa' },
          body:  { en: 'Backyard birthdays across {places}, cooked right where the party is.',
                   es: 'Cumpleaños en el patio en {places}, cocinados justo donde está la fiesta.' } },
        { title: { en: 'Simple to book', es: 'Fácil de reservar' },
          body:  { en: 'Pick a date online and tell us about the party. Tony sends your quote, and a {deposit} deposit reserves it.',
                   es: 'Elige una fecha en línea y cuéntanos de la fiesta. Tony te envía la cotización, y un depósito de {deposit} la aparta.' } }
      ],
      infoLede: { en: 'The essentials for planning a birthday with us.', es: 'Lo esencial para planear un cumpleaños con nosotros.' },
      suggestedPackage: 'grand-fiesta',
      packageGuide: { en: 'Grand Fiesta is the package designed with birthdays in mind. Keeping it small? Backyard Fiesta is made for backyard parties and casual get-togethers. Either way, Tony confirms your final quote.',
                      es: 'Gran Fiesta es el paquete pensado para cumpleaños. ¿Algo más pequeño? Fiesta en el Patio está hecha para fiestas en el patio y reuniones casuales. En cualquier caso, Tony confirma tu cotización final.' },
      faqs: ['bday-home', 'book-early', 'cost', 'customize'],
      ctaTitle: { en: 'Let\'s make it a birthday they remember.', es: 'Hagamos un cumpleaños para recordar.' }
    },
    {
      id: 'graduations', slug: 'graduations', order: 3,
      name: { en: 'Graduations', es: 'Graduaciones' },
      meta: {
        title: 'Graduation Party Taco Catering in the Tri-Cities | TC Tacos Catering',
        description: 'Graduation party catering in Kennewick, Pasco and Richland: tacos cooked fresh on-site from our food truck. Three trucks, up to three events a day.',
        descriptionLive: 'Graduation party catering in Kennewick, Pasco and Richland: tacos cooked fresh on-site from our food truck. Three trucks, up to three events a day. Packages start at {from}.',
        ogTitle: 'Graduation Party Taco Catering | TC Tacos Catering'
      },
      eyebrow: { en: 'Graduation catering', es: 'Catering para graduaciones' },
      title: { en: 'Graduation party catering <em>for the whole crowd.</em>', es: 'Catering de graduación <em>para todos tus invitados.</em>' },
      lede: { en: 'Celebrate your graduate with tacos cooked fresh on-site. We serve, and you spend the party with family, friends and the person of the hour.',
              es: 'Celebra a tu graduado con tacos cocinados al momento. Nosotros servimos y tú pasas la fiesta con familia, amigos y el festejado.' },
      image: { base: 'g-sunset', width: 1600, height: 900,
               alt: { en: 'The TC Tacos trailer serving window open with the sun setting behind the yard',
                      es: 'La ventanilla del tráiler de TC Tacos abierta con el sol poniéndose detrás del patio' } },
      benefitsTitle: { en: 'Made for graduation season', es: 'Hecho para la temporada de graduaciones' },
      benefits: [
        { title: { en: 'Celebrate the graduate', es: 'Celebra al graduado' },
          body:  { en: 'Spend the party with your graduate and your guests, not at the stove or the serving table.',
                   es: 'Pasa la fiesta con tu graduado y tus invitados, no en la estufa ni en la mesa de servicio.' } },
        { title: { en: 'Three trucks for busy weekends', es: 'Tres tráileres para fines de semana ocupados' },
          body:  { en: 'We can serve up to three events a day, which helps when every family wants the same weekend. Reserve early.',
                   es: 'Podemos atender hasta tres eventos por día, lo que ayuda cuando todas las familias quieren el mismo fin de semana. Reserva con tiempo.' } },
        { title: { en: 'Fresh for every guest', es: 'Fresco para cada invitado' },
          body:  { en: 'Tacos are cooked at your party and served hot, not dropped off hours before.',
                   es: 'Los tacos se cocinan en tu fiesta y se sirven calientes, no se dejan horas antes.' } },
        { title: { en: 'One quote, confirmed by Tony', es: 'Una cotización, confirmada por Tony' },
          body:  { en: 'Share your guest count, location and menu. Tony reviews it and confirms your total.',
                   es: 'Comparte el número de invitados, la ubicación y el menú. Tony lo revisa y confirma tu total.' } }
      ],
      infoLede: { en: 'The essentials for planning a graduation party with us.', es: 'Lo esencial para planear una fiesta de graduación con nosotros.' },
      suggestedPackage: 'grand-fiesta',
      packageGuide: { en: 'Grand Fiesta is the package designed with graduation parties in mind. A smaller family gathering can start from Backyard Fiesta, and a larger open celebration from Signature Celebration. Your final quote depends on your guest count, menu and location.',
                      es: 'Gran Fiesta es el paquete pensado para fiestas de graduación. Una reunión familiar más pequeña puede empezar con Fiesta en el Patio, y una celebración más grande con Celebración Signature. Tu cotización final depende del número de invitados, el menú y la ubicación.' },
      faqs: ['grad-season', 'grad-home', 'cost', 'deposit'],
      ctaTitle: { en: 'Lock in your graduation party date.', es: 'Aparta la fecha de tu fiesta de graduación.' }
    },
    {
      id: 'corporate-events', slug: 'corporate-events', order: 4,
      name: { en: 'Corporate events', es: 'Eventos corporativos' },
      meta: {
        title: 'Corporate Taco Catering in the Tri-Cities | TC Tacos Catering',
        description: 'Taco catering for team lunches, customer appreciation days and holiday parties at workplaces in Kennewick, Pasco and Richland. Cooked fresh on-site; Tony confirms your quote.',
        ogTitle: 'Corporate Taco Catering | TC Tacos Catering'
      },
      eyebrow: { en: 'Corporate catering', es: 'Catering corporativo' },
      title: { en: 'Company catering <em>your team will look forward to.</em>', es: 'Catering para empresas <em>que tu equipo va a esperar.</em>' },
      lede: { en: 'Team lunches, customer appreciation days and holiday parties, catered with tacos cooked fresh on-site at your workplace or venue.',
              es: 'Comidas de equipo, días de agradecimiento a clientes y fiestas de fin de año, con tacos cocinados al momento en tu lugar de trabajo o salón.' },
      image: { base: 'serving', width: 1600, height: 900,
               alt: { en: 'Guests lining up at the TC Tacos serving table at dusk while staff serve from the trailer',
                      es: 'Invitados haciendo fila en la mesa de servicio de TC Tacos al atardecer mientras el equipo sirve desde el tráiler' } },
      benefitsTitle: { en: 'Why teams like a taco truck', es: 'Por qué un taco truck para tu equipo' },
      benefits: [
        { title: { en: 'Nothing for your team to manage', es: 'Nada que tu equipo tenga que organizar' },
          body:  { en: 'We arrive, set up, cook and serve. No drop-off trays to sort out between meetings.',
                   es: 'Llegamos, nos instalamos, cocinamos y servimos. Sin charolas que acomodar entre juntas.' } },
        { title: { en: 'A break from the usual lunch', es: 'Un descanso de la comida de siempre' },
          body:  { en: 'Food cooked in front of your people turns an ordinary day into an event.',
                   es: 'La comida cocinada frente a tu gente convierte un día normal en un evento.' } },
        { title: { en: 'At your workplace', es: 'En tu lugar de trabajo' },
          body:  { en: 'We cater at workplaces and venues across {places}.',
                   es: 'Atendemos lugares de trabajo y salones en {places}.' } },
        { title: { en: 'Clear starting prices', es: 'Precios iniciales claros' },
          body:  { en: 'Packages start at {from}, and Tony confirms your final total after reviewing your event.',
                   es: 'Los paquetes empiezan en {from}, y Tony confirma tu total final después de revisar tu evento.' } }
      ],
      infoLede: { en: 'The essentials for planning a company event with us.', es: 'Lo esencial para planear un evento de empresa con nosotros.' },
      suggestedPackage: 'grand-fiesta',
      packageGuide: { en: 'Grand Fiesta is the package designed with company events in mind. A larger, community-style gathering can start from Signature Celebration. Tony confirms your final quote based on your headcount, menu and location.',
                      es: 'Gran Fiesta es el paquete pensado para eventos de empresa. Una reunión más grande, tipo comunidad, puede empezar con Celebración Signature. Tony confirma tu cotización final según el número de personas, el menú y la ubicación.' },
      faqs: ['corp-workplace', 'corp-types', 'corp-boxes', 'cost'],
      ctaTitle: { en: 'Book tacos for your next company event.', es: 'Reserva tacos para tu próximo evento de empresa.' }
    },
    {
      id: 'private-celebrations', slug: 'private-celebrations', order: 5,
      name: { en: 'Private celebrations', es: 'Celebraciones privadas' },
      meta: {
        title: 'Private Party Taco Catering in the Tri-Cities | TC Tacos Catering',
        description: 'Taco catering for family dinners, reunions and private parties in Kennewick, Pasco and Richland. Cooked fresh on-site from our food truck.',
        descriptionLive: 'Taco catering for family dinners, reunions and private parties in Kennewick, Pasco and Richland. Cooked fresh on-site from our food truck. Packages start at {from}.',
        ogTitle: 'Private Party Taco Catering | TC Tacos Catering'
      },
      eyebrow: { en: 'Private party catering', es: 'Catering para fiestas privadas' },
      title: { en: 'Private party catering <em>for the people who matter most.</em>', es: 'Catering para fiestas privadas <em>con la gente que más quieres.</em>' },
      lede: { en: 'Family dinners, reunions and weekend get-togethers. We bring the truck and cook fresh on-site, so the host gets to sit down too.',
              es: 'Cenas familiares, reuniones y fines de semana con amigos. Llevamos el tráiler y cocinamos al momento, para que quien organiza también se siente a disfrutar.' },
      image: { base: 'golden', width: 1600, height: 900,
               alt: { en: 'The TC Tacos trailer at sunset with the serving window open and staff setting up',
                      es: 'El tráiler de TC Tacos al atardecer con la ventanilla abierta y el equipo preparando' } },
      benefitsTitle: { en: 'Why hosts bring the taco truck home', es: 'Por qué llevar el taco truck a casa' },
      benefits: [
        { title: { en: 'The host gets a night off', es: 'Quien organiza también descansa' },
          body:  { en: 'No cooking, no warming trays and no running back and forth to the kitchen.',
                   es: 'Sin cocinar, sin charolas calientes y sin ir y venir a la cocina.' } },
        { title: { en: 'Cooked fresh in front of your guests', es: 'Cocinado frente a tus invitados' },
          body:  { en: 'Everything is made on-site and served hot off the griddle.',
                   es: 'Todo se prepara en el lugar y se sirve recién salido de la plancha.' } },
        { title: { en: 'We come to you', es: 'Vamos hasta ti' },
          body:  { en: 'Homes and venues across {places}.',
                   es: 'Casas y salones en {places}.' } },
        { title: { en: 'Starting at {from}', es: 'Desde {from}' },
          body:  { en: 'Backyard Fiesta is our starting point for casual get-togethers. Tony confirms your final total.',
                   es: 'Fiesta en el Patio es nuestro punto de partida para reuniones casuales. Tony confirma tu total final.' } }
      ],
      infoLede: { en: 'The essentials for planning a private celebration with us.', es: 'Lo esencial para planear una celebración privada con nosotros.' },
      suggestedPackage: 'backyard-fiesta',
      packageGuide: { en: 'Backyard Fiesta is made for backyard parties, family dinners and casual get-togethers. Bigger family reunion? Grand Fiesta or Signature Celebration may be a better starting point. Tony confirms your final quote either way.',
                      es: 'Fiesta en el Patio está hecha para fiestas en el patio, cenas familiares y reuniones casuales. ¿Una reunión familiar más grande? Gran Fiesta o Celebración Signature pueden ser un mejor punto de partida. En cualquier caso, Tony confirma tu cotización final.' },
      faqs: ['priv-types', 'priv-small', 'customize', 'dietary'],
      ctaTitle: { en: 'Bring the taco truck to your next get-together.', es: 'Lleva el taco truck a tu próxima reunión.' }
    }
  ]
};
