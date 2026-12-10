/* ============================================================
   TC TACOS — MENU DATA   data/menu.js
   ------------------------------------------------------------
   The single source of truth for the menu. Every page renders
   from this file (homepage reel + tabs, /menu page). When the
   shared backend arrives, replace this file with records from the
   database in the same shape; renderers need no changes.

   Verification rules (CLAUDE.md):
   • Only dishes confirmed in the business facts are listed.
   • `ingredients` holds only what is verified (the protein / main
     filling). Leave it null when nothing is confirmed.
   • `dietary` stays empty until a label is verified by TC Tacos.
     Never infer "gluten-free", "vegetarian", etc.
   • Menu options can vary by event.
   ============================================================ */

/**
 * @typedef {{ en: string, es: string }} LocalizedText
 *
 * @typedef {Object} MenuCategory
 * @property {string} id            Stable slug, also used in URLs (#tacos)
 * @property {LocalizedText} name
 * @property {LocalizedText} blurb  One line shown under the category title
 *
 * @typedef {Object} MenuImage
 * @property {string} base          Path without size/extension, e.g. "assets/menu/asada-tacos"
 *                                  Files: `${base}-360.webp` (360w) and `${base}.webp` (720w)
 * @property {LocalizedText} alt
 *
 * @typedef {Object} MenuItem
 * @property {string} id
 * @property {string} category      MenuCategory.id
 * @property {LocalizedText} name
 * @property {LocalizedText} description
 * @property {LocalizedText|null} ingredients  Verified ingredient info only
 * @property {string[]} dietary     Verified dietary labels only (none yet)
 * @property {boolean} cateringEligible
 * @property {MenuImage} image
 *
 * @typedef {Object} MenuData
 * @property {string} version
 * @property {MenuCategory[]} categories
 * @property {MenuItem[]} items
 */

/** @type {MenuData} */
window.TC_MENU = {
  version: '2026-12-09',

  categories: [
    { id: 'tacos',
      name: { en: 'Tacos', es: 'Tacos' },
      blurb: { en: 'Three classic fillings, cooked on the griddle at your event.', es: 'Tres rellenos clásicos, cocinados en la plancha en tu evento.' } },
    { id: 'quesadillas',
      name: { en: 'Quesadillas', es: 'Quesadillas' },
      blurb: { en: 'The same three meats with melted cheese in a griddled tortilla.', es: 'Las mismas tres carnes con queso derretido en tortilla a la plancha.' } },
    { id: 'specialties',
      name: { en: 'Specialties', es: 'Especialidades' },
      blurb: { en: 'Crowd favorites for when you want something extra.', es: 'Favoritos para cuando quieres algo especial.' } },
    { id: 'drinks',
      name: { en: 'Drinks', es: 'Bebidas' },
      blurb: { en: 'Something cold to go with everything.', es: 'Algo frío para acompañar todo.' } }
  ],

  items: [
    { id: 'asada-tacos', category: 'tacos',
      name: { en: 'Asada Tacos', es: 'Tacos de Asada' },
      description: { en: 'Grilled, seasoned steak, cooked on the griddle at your event and served hot.', es: 'Carne de res sazonada a la plancha, cocinada en tu evento y servida caliente.' },
      ingredients: { en: 'Seasoned steak', es: 'Carne de res sazonada' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/asada-tacos', alt: { en: 'Asada tacos on a plate', es: 'Tacos de asada en un plato' } } },

    { id: 'al-pastor-tacos', category: 'tacos',
      name: { en: 'Al Pastor Tacos', es: 'Tacos de Pastor' },
      description: { en: 'Marinated pork with a rich, savory flavor, a taco truck classic.', es: 'Cerdo marinado con un sabor intenso, un clásico de taco truck.' },
      ingredients: { en: 'Marinated pork', es: 'Cerdo marinado' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/al-pastor-tacos', alt: { en: 'Al pastor tacos on a plate', es: 'Tacos de pastor en un plato' } } },

    { id: 'pollo-tacos', category: 'tacos',
      name: { en: 'Pollo Tacos', es: 'Tacos de Pollo' },
      description: { en: 'Seasoned chicken, a simple, crowd-pleasing choice.', es: 'Pollo sazonado, una opción sencilla que gusta a todos.' },
      ingredients: { en: 'Seasoned chicken', es: 'Pollo sazonado' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/pollo-tacos', alt: { en: 'Pollo tacos on a plate', es: 'Tacos de pollo en un plato' } } },

    { id: 'asada-quesadilla', category: 'quesadillas',
      name: { en: 'Asada Quesadilla', es: 'Quesadilla de Asada' },
      description: { en: 'Seasoned steak and melted cheese in a griddled tortilla.', es: 'Carne de res sazonada y queso derretido en tortilla a la plancha.' },
      ingredients: { en: 'Seasoned steak, melted cheese', es: 'Carne de res sazonada, queso derretido' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/asada-quesadilla', alt: { en: 'Asada quesadilla', es: 'Quesadilla de asada' } } },

    { id: 'al-pastor-quesadilla', category: 'quesadillas',
      name: { en: 'Al Pastor Quesadilla', es: 'Quesadilla de Pastor' },
      description: { en: 'Marinated pork and melted cheese, crisped on the griddle.', es: 'Cerdo marinado y queso derretido, dorados en la plancha.' },
      ingredients: { en: 'Marinated pork, melted cheese', es: 'Cerdo marinado, queso derretido' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/al-pastor-quesadilla', alt: { en: 'Al pastor quesadilla', es: 'Quesadilla de pastor' } } },

    { id: 'pollo-quesadilla', category: 'quesadillas',
      name: { en: 'Pollo Quesadilla', es: 'Quesadilla de Pollo' },
      description: { en: 'Seasoned chicken and melted cheese, golden from the griddle.', es: 'Pollo sazonado y queso derretido, dorados en la plancha.' },
      ingredients: { en: 'Seasoned chicken, melted cheese', es: 'Pollo sazonado, queso derretido' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/pollo-quesadilla', alt: { en: 'Pollo quesadilla', es: 'Quesadilla de pollo' } } },

    { id: 'quesabirria', category: 'specialties',
      name: { en: 'Quesabirria', es: 'Quesabirria' },
      description: { en: 'Birria and melted cheese in a crisped tortilla, a showstopper at any party.', es: 'Birria y queso derretido en tortilla dorada, la estrella de cualquier fiesta.' },
      ingredients: { en: 'Birria, melted cheese', es: 'Birria, queso derretido' },
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/quesabirria', alt: { en: 'Quesabirria tacos', es: 'Tacos de quesabirria' } } },

    { id: 'taco-boxes', category: 'specialties',
      name: { en: 'Taco Boxes', es: 'Cajas de Tacos' },
      description: { en: 'Boxed taco spreads that are easy to set out and share with a crowd.', es: 'Tacos en caja, fáciles de servir y compartir con un grupo grande.' },
      ingredients: null,
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/taco-boxes', alt: { en: 'Taco boxes', es: 'Cajas de tacos' } } },

    { id: 'sodas', category: 'drinks',
      name: { en: 'Sodas', es: 'Refrescos' },
      description: { en: 'Cold sodas to keep the party going.', es: 'Refrescos fríos para mantener la fiesta.' },
      ingredients: null,
      dietary: [], cateringEligible: true,
      image: { base: 'assets/menu/sodas', alt: { en: 'Bottled sodas', es: 'Refrescos en botella' } } }
  ]
};
